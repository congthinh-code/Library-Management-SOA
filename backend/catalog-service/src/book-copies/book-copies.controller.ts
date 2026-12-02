import { BadRequestException, Body, Controller, Get, NotFoundException, Param, Patch, Post,} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { BookCopy } from './entities/book-copy.entity';
import { BookCopiesService } from './book-copies.service';
import { CreateBookCopyDto } from './dto/create-book-copy.dto';

@Controller('copies')
export class BookCopiesController {
  constructor(
    @InjectRepository(BookCopy)
    private readonly bookCopyRepo: Repository<BookCopy>,
  ) {}

  @Get('stats')
  async getStats() {
    const rows = await this.bookCopyRepo
      .createQueryBuilder('copy')
      .select('copy.status', 'status')
      .addSelect('COUNT(*)', 'count')
      .groupBy('copy.status')
      .getRawMany<{ status: string; count: string }>();

    const byStatus = Object.fromEntries(
      rows.map((row) => [row.status, Number(row.count)]),
    );

    const totalCopies = Object.values(byStatus).reduce(
      (sum, count) => sum + count,
      0,
    );

    return {
      data: {
        totalCopies,
        availableCopies: byStatus['AVAILABLE'] ?? 0,
        byStatus,
      },
      message: 'Success',
    };
  }

  @Get(':id')
  async findOne(@Param('id') id: string) {
    const copy = await this.bookCopyRepo.findOne({
      where: { copy_id: id },
      relations: {
        book: true,
      },
    });

    if (!copy) {
      throw new NotFoundException(`Không tìm thấy bản sao sách với ID = ${id}`);
    }

    return {
      data: {
        id: String(copy.copy_id),
        bookId: String(copy.book?.book_id ?? ''),
        copyCode: copy.copy_code,
        status: copy.status,
      },
      message: 'Success',
    };
  }

  @Patch(':id/status')
  async updateStatus(
    @Param('id') id: string,
    @Body('status') status: string,
  ) {
    if (!status) {
      throw new BadRequestException('Trường status không được để trống');
    }

    const copy = await this.bookCopyRepo.findOne({
      where: { copy_id: id },
      relations: {
        book: true,
      },
    });

    if (!copy) {
      throw new NotFoundException(`Không tìm thấy bản sao sách với ID = ${id}`);
    }

    copy.status = status;
    const updated = await this.bookCopyRepo.save(copy);

    return {
      data: {
        id: String(updated.copy_id),
        bookId: String(updated.book?.book_id ?? ''),
        copyCode: updated.copy_code,
        status: updated.status,
      },
      message: 'Cập nhật trạng thái bản sao sách thành công',
    };
  }
}

@Controller('books/:bookId/copies')
export class BookCopiesByBookController {
  constructor(
    private readonly bookCopiesService: BookCopiesService,
  ) {}

  @Get()
  findByBook(@Param('bookId') bookId: string) {
    return this.bookCopiesService.findByBook(bookId);
  }

  @Post()
  create(
    @Param('bookId') bookId: string,
    @Body() dto: CreateBookCopyDto,
  ) {
    return this.bookCopiesService.create(bookId, dto);
  }
}
