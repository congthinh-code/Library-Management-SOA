import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BookCopy } from './entities/book-copy.entity';
import { Book } from '../books/entities/book.entity';
import { BookCopiesController, BookCopiesByBookController, } from './book-copies.controller';
import { BookCopiesService } from './book-copies.service';

@Module({
  imports: [TypeOrmModule.forFeature([BookCopy, Book])],
  controllers: [BookCopiesController, BookCopiesByBookController],
  providers: [BookCopiesService],
})
export class BookCopiesModule {}
