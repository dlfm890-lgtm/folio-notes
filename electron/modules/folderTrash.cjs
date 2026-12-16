const fs = require('fs');
const path = require('path');
const { isPathInsideVault } = require('./security.cjs');

const PROTECTED_TOP_DIRS = new Set(['.trash', '.history', '.git', '_assets']);

function sanitizeBaseName(name) {
  const cleaned = String(name || '폴더')
    .replace(/[\\/:*?"<>|]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned || '이름 없음';
}

function reserveUniqueTrashMdPath(trashDir, baseTitle, reservedSet) {
  const safeBase = sanitizeBaseName(baseTitle);
  let candidate = path.join(trashDir, `${safeBase}.md`);
  let counter = 2;
  while (fs.existsSync(candidate) || reservedSet.has(candidate)) {
    candidate = path.join(trashDir, `${safeBase} (${counter}).md`);
    counter += 1;
  }
  reservedSet.add(candidate);
  return candidate;
}

/**
 * Atomically moves every file inside `fullPath` to `.trash/` (Markdown notes)
 * or `.trash/_deleted_files/<stamp>_<folder>/` (images, PDFs, attachments),
 * verifies byte-for-byte sizes, and ONLY THEN unlinks originals and removes
 * empty directories bottom-up with `fs.rmdirSync` (refuses non-empty directories).
 *
 * If ANY step fails, rolls back completely so zero original files are lost,
 * and throws a user-facing Korean error cancelling the deletion.
 *
 * @param {object} opts
 * @param {string} opts.fullPath - Resolved absolute path of folder to delete
 * @param {string} opts.vaultPath - Resolved absolute path of vault root
 * @param {object} [opts.fsImpl] - Optional fs override for fault-injection unit tests
 */
function deleteFolderToTrashAtomically({ fullPath, vaultPath, fsImpl = fs }) {
  if (!fullPath || !vaultPath) {
    throw new Error('삭제할 폴더 경로가 올바르지 않습니다.');
  }

  const resolvedFull = path.resolve(fullPath);
  const resolvedVault = path.resolve(vaultPath);

  if (resolvedFull === resolvedVault) {
    throw new Error('루트 보관함 폴더는 삭제할 수 없습니다.');
  }

  if (!isPathInsideVault(resolvedFull, resolvedVault)) {
    throw new Error('보안 오류: 보관함 외부 폴더는 삭제할 수 없습니다.');
  }

  if (!fsImpl.existsSync(resolvedFull)) {
    throw new Error('삭제할 폴더를 찾을 수 없습니다.');
  }

  const relFromVault = path.relative(resolvedVault, resolvedFull);
  const topSegment = relFromVault.split(path.sep)[0];
  if (!topSegment || topSegment === '..' || PROTECTED_TOP_DIRS.has(topSegment)) {
    throw new Error(`시스템 보호 폴더(${topSegment || '/'})는 삭제할 수 없습니다.`);
  }

  const rootStat = fsImpl.lstatSync(resolvedFull);
  if (rootStat.isSymbolicLink() || !rootStat.isDirectory()) {
    throw new Error('일반 폴더만 삭제할 수 있습니다 (심볼릭 링크 삭제 차단).');
  }

  // Enumerate all files and subdirectories (deepest directories first for safe rmdirSync)
  const files = [];
  const subdirs = [];

  function walk(currentDir, relSub) {
    const entries = fsImpl.readdirSync(currentDir, { withFileTypes: true });
    for (const entry of entries) {
      const absEntry = path.join(currentDir, entry.name);
      const nextRel = relSub ? path.join(relSub, entry.name) : entry.name;
      const st = fsImpl.lstatSync(absEntry);

      if (st.isSymbolicLink()) {
        throw new Error(
          `폴더 내부에 심볼릭 링크(${nextRel})가 포함되어 있어 안전을 위해 폴더 삭제를 취소했습니다.`
        );
      }

      if (st.isDirectory()) {
        walk(absEntry, nextRel);
        subdirs.push(absEntry); // pushed post-order (children before parents)
      } else if (st.isFile()) {
        files.push({
          srcPath: absEntry,
          relSub: nextRel,
          name: entry.name,
          isMarkdown: entry.name.toLowerCase().endsWith('.md'),
          size: st.size,
        });
      } else {
        throw new Error(`지원되지 않는 특수 파일(${nextRel})이 있어 폴더 삭제를 취소했습니다.`);
      }
    }
  }

  walk(resolvedFull, '');

  const trashDir = path.join(resolvedVault, '.trash');
  const folderStamp = `${Date.now()}_${sanitizeBaseName(path.basename(resolvedFull))}`;
  const filesTrashBase = path.join(trashDir, '_deleted_files', folderStamp);

  fsImpl.mkdirSync(trashDir, { recursive: true });

  const reservedTrashPaths = new Set();
  const copiedItems = [];
  const createdTrashDirs = [];

  const ensureTrashParentDir = (dirPath) => {
    if (!fsImpl.existsSync(dirPath)) {
      fsImpl.mkdirSync(dirPath, { recursive: true });
      createdTrashDirs.push(dirPath);
    }
  };

  const cleanupCopiedTrashArtifacts = () => {
    for (let i = copiedItems.length - 1; i >= 0; i--) {
      try {
        if (fsImpl.existsSync(copiedItems[i].destPath)) {
          fsImpl.unlinkSync(copiedItems[i].destPath);
        }
      } catch {
        // best-effort rollback cleanup inside .trash
      }
    }
    // Remove filesTrashBase subdirectories if created and empty
    const tryRemoveEmptyTree = (dir) => {
      if (!fsImpl.existsSync(dir)) return;
      try {
        for (const e of fsImpl.readdirSync(dir, { withFileTypes: true })) {
          const p = path.join(dir, e.name);
          if (e.isDirectory()) tryRemoveEmptyTree(p);
        }
        fsImpl.rmdirSync(dir);
      } catch {
        // ignore non-empty
      }
    };
    tryRemoveEmptyTree(filesTrashBase);
  };

  // ================= PHASE 1: COPY & VERIFY (ZERO ORIGINAL UNLINKS) =================
  for (const file of files) {
    let destPath;
    if (file.isMarkdown) {
      const baseTitle = path.basename(file.name, path.extname(file.name));
      destPath = reserveUniqueTrashMdPath(trashDir, baseTitle, reservedTrashPaths);
    } else {
      destPath = path.join(filesTrashBase, file.relSub);
    }

    try {
      ensureTrashParentDir(path.dirname(destPath));
      fsImpl.copyFileSync(file.srcPath, destPath, fs.constants.COPYFILE_EXCL);
      if (!fsImpl.existsSync(destPath)) {
        throw new Error('복사된 휴지통 파일을 확인할 수 없습니다');
      }
      const destStat = fsImpl.statSync(destPath);
      if (destStat.size !== file.size) {
        throw new Error(`파일 크기 불일치 (원본 ${file.size}B ≠ 사본 ${destStat.size}B)`);
      }
      copiedItems.push({ ...file, destPath });
    } catch (err) {
      cleanupCopiedTrashArtifacts();
      throw new Error(
        `휴지통으로 파일을 안전하게 옮기지 못해 폴더 삭제를 취소했습니다 (${file.relSub}: ${err.code || err.message})`
      );
    }
  }

  // ================= PHASE 2: UNLINK ORIGINALS & RMDIR EMPTY FOLDERS =================
  const unlinkedItems = [];
  try {
    for (const item of copiedItems) {
      fsImpl.unlinkSync(item.srcPath);
      unlinkedItems.push(item);
    }

    // Remove subdirectories deepest-first using rmdirSync (only deletes truly empty directories)
    for (const dir of subdirs) {
      fsImpl.rmdirSync(dir);
    }
    fsImpl.rmdirSync(resolvedFull);
  } catch (err) {
    // Restore any already-unlinked source files from their verified .trash copies!
    let restoreFailed = false;
    for (let i = unlinkedItems.length - 1; i >= 0; i--) {
      const item = unlinkedItems[i];
      try {
        fsImpl.mkdirSync(path.dirname(item.srcPath), { recursive: true });
        if (!fsImpl.existsSync(item.srcPath) && fsImpl.existsSync(item.destPath)) {
          fsImpl.copyFileSync(item.destPath, item.srcPath);
        }
      } catch {
        restoreFailed = true;
      }
    }
    if (!restoreFailed) {
      cleanupCopiedTrashArtifacts();
    }
    const reason = err.code || err.message || '권한 또는 파일 잠금 오류';
    throw new Error(
      restoreFailed
        ? `폴더 삭제 중 오류가 발생했습니다. 원본 사본은 휴지통(.trash)에 보존되어 있습니다 (${reason})`
        : `원본 폴더 정리 중 오류가 발생해 폴더 삭제를 취소하고 모든 파일을 원래 상태로 복구했습니다 (${reason})`
    );
  }

  return {
    movedMdCount: copiedItems.filter((i) => i.isMarkdown).length,
    movedAttachmentCount: copiedItems.filter((i) => !i.isMarkdown).length,
  };
}

module.exports = {
  deleteFolderToTrashAtomically,
};
