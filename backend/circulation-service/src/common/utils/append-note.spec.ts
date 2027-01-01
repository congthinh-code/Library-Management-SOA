import { appendNote } from './append-note.js';

describe('appendNote', () => {
  it('nối ghi chú kèm nhãn', () => {
    expect(appendNote(null, 'mới', 'Trả sách')).toBe('mới');
    expect(appendNote('cũ', 'mới', 'Trả sách')).toBe('cũ | Trả sách: mới');
  });

  it('cho đúng 500 ký tự, báo 400 khi vượt', () => {
    expect(appendNote('a'.repeat(496), 'b')).toHaveLength(500);
    expect(() => appendNote('a'.repeat(497), 'b')).toThrow('ít nhất 1 ký tự');
  });
});
