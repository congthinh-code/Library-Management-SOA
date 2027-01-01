import { BadRequestException } from '@nestjs/common';

export const MAX_NOTE_LENGTH = 500;

/** Nối ghi chú mới vào ghi chú cũ, báo 400 nếu vượt độ dài cột trong database. */
export function appendNote(
  current: string | null | undefined,
  note: string,
  label?: string,
): string {
  const result = current
    ? `${current} | ${label ? `${label}: ` : ''}${note}`
    : note;
  if (result.length > MAX_NOTE_LENGTH) {
    const excess = result.length - MAX_NOTE_LENGTH;
    throw new BadRequestException(
      `Ghi chú quá dài khi ghép với ghi chú đã có. Vui lòng rút ngắn ít nhất ${excess} ký tự.`,
    );
  }
  return result;
}
