// Korea AeroSpace Administration annual calendar releases, including the 2026
// April revision to Labor Day and Constitution Day. Dates use Korean civil time.
const fixed: Record<string, string> = {
  '01-01': '신정', '03-01': '삼일절', '05-01': '노동절', '05-05': '어린이날',
  '06-06': '현충일', '07-17': '제헌절', '08-15': '광복절', '10-03': '개천절',
  '10-09': '한글날', '12-25': '기독탄신일',
};
const annual: Record<number, Record<string, string>> = {
  2026: {
    '02-16': '설 연휴', '02-17': '설날', '02-18': '설 연휴', '03-02': '삼일절 대체공휴일',
    '05-24': '부처님오신날', '05-25': '부처님오신날 대체공휴일', '06-03': '전국동시지방선거',
    '08-17': '광복절 대체공휴일', '09-24': '추석 연휴', '09-25': '추석',
    '09-26': '추석 연휴', '10-05': '개천절 대체공휴일',
  },
  2027: {
    '02-06': '설 연휴', '02-07': '설날', '02-08': '설 연휴', '02-09': '설날 대체공휴일',
    '05-03': '노동절 대체공휴일', '05-13': '부처님오신날', '07-19': '제헌절 대체공휴일',
    '08-16': '광복절 대체공휴일', '09-14': '추석 연휴', '09-15': '추석',
    '09-16': '추석 연휴', '10-04': '개천절 대체공휴일', '10-11': '한글날 대체공휴일',
    '12-27': '기독탄신일 대체공휴일',
  },
};
export function koreanHoliday(date: string) {
  const holidays = annual[Number(date.slice(0, 4))];
  const day = date.slice(5);
  return holidays && (holidays[day] || fixed[day]);
}
