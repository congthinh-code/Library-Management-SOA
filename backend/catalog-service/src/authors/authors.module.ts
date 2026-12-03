import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Author } from './entities/author.entity';
import { AuthorsController } from './authors.controller';
import { AuthorsService } from './authors.service';
import { BookAuthor } from '../book-authors/entities/book-author.entity';

@Module({
  imports: [TypeOrmModule.forFeature([Author, BookAuthor])],
  controllers: [AuthorsController],
  providers: [AuthorsService],
})
export class AuthorsModule {}