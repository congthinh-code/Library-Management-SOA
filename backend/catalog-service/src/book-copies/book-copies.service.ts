
import {
  Injectable,
  BadRequestException,
  NotFoundException,
  ConflictException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { BookCopy } from './entities/book-copy.entity';
import { Book } from '../books/entities/book.entity';
import { CreateBookCopyDto } from './dto/create-book-copy.dto';

@Injectable()
export class BookCopiesService {
  constructor(
    @InjectRepository(BookCopy)
    private readonly bookCopyRepo: Repository<BookCopy>,

    @InjectRepository(Book)
    private readonly bookRepo: Repository<Book>,
  ) {}

  async findByBook(bookId: string) {
    if (!/^[1-9]\d*$/.test(bookId)) {
      throw new BadRequestException('ID sách không hợp lệ');
    }

    const book = await this.bookRepo.findOne({
      where: { book_id: bookId },
    });

    if (!book) {
      throw new NotFoundException('Không tìm thấy sách');
    }

    const copies = await this.bookCopyRepo.find({
      where: { book: { book_id: bookId } },
      order: { copy_id: 'ASC' },
    });

    return {
      data: copies.map((copy) => ({
        id: String(copy.copy_id),
        bookId: String(bookId),
        copyCode: copy.copy_code,
        status: copy.status,
      })),
      message: 'Success',
    };
  }

  async create(bookId: string, dto: CreateBookCopyDto) {
    if (!/^[1-9]\d*$/.test(bookId)) {
      throw new BadRequestException('ID sách không hợp lệ');
    }

    const book = await this.bookRepo.findOne({
      where: { book_id: bookId },
    });

    if (!book) {
      throw new NotFoundException('Không tìm thấy sách');
    }

    const copyCode = dto.copyCode.trim();

    if (!copyCode) {
      throw new BadRequestException('Mã bản sao không được để trống');
    }

    const existingCopy = await this.bookCopyRepo.findOne({
      where: { copy_code: copyCode },
    });

    if (existingCopy) {
      throw new ConflictException('Mã bản sao đã tồn tại');
    }

    const copy = this.bookCopyRepo.create({
      copy_code: copyCode,
      book,
    });

    const savedCopy = await this.bookCopyRepo.save(copy);

    return {
      data: {
        id: String(savedCopy.copy_id),
        bookId: String(bookId),
        copyCode: savedCopy.copy_code,
        status: savedCopy.status,
      },
      message: 'Tạo bản sao sách thành công',
    };
  }
}
