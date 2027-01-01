import {
  calculateOverdueDays,
  endOfVietnamDay,
  latestRenewalDueDate,
  parseDueDate,
} from './circulation-date.js';

const at = (iso: string) => new Date(iso);

describe('circulation-date', () => {
  it('hiểu giá trị chỉ có ngày là hết ngày đó theo giờ Việt Nam', () => {
    expect(parseDueDate('2027-01-20')).toEqual(at('2027-01-20T16:59:59Z'));
    expect(parseDueDate('2027-01-20T10:00:00Z')).toEqual(at('2027-01-20T10:00:00Z'));
  });

  it('tính hết ngày quanh nửa đêm Việt Nam', () => {
    expect(endOfVietnamDay(at('2027-01-20T16:59:59Z'))).toEqual(at('2027-01-20T16:59:59Z'));
    expect(endOfVietnamDay(at('2027-01-20T17:00:00Z'))).toEqual(at('2027-01-21T16:59:59Z'));
  });

  it('tính 7 ngày từ hạn cũ khi còn hạn, từ ngày duyệt khi quá hạn', () => {
    const due = at('2027-01-20T03:00:00Z');
    expect(latestRenewalDueDate(due, at('2027-01-10T03:00:00Z'), 7)).toEqual(at('2027-01-27T16:59:59Z'));
    expect(latestRenewalDueDate(due, at('2027-01-30T03:00:00Z'), 7)).toEqual(at('2027-02-06T16:59:59Z'));
  });

  it('trễ dưới 1 ngày tính là 1 ngày', () => {
    const due = at('2027-01-20T03:00:00Z');
    expect(calculateOverdueDays(due, due)).toBe(0);
    expect(calculateOverdueDays(due, at('2027-01-20T04:00:00Z'))).toBe(1);
    expect(calculateOverdueDays(due, at('2027-01-21T03:00:00Z'))).toBe(1);
    expect(calculateOverdueDays(due, at('2027-01-21T03:00:01Z'))).toBe(2);
  });
});
