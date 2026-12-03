import { Injectable, BadRequestException, ConflictException, NotFoundException, } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Author } from './entities/author.entity';
import { CreateAuthorDto } from './dto/create-author.dto';
import { UpdateAuthorDto } from './dto/update-author.dto';
import { BookAuthor } from '../book-authors/entities/book-author.entity';

@Injectable()
export class AuthorsService {
  constructor(
    @InjectRepository(Author)
    private readonly authorRepository: Repository<Author>,
    @InjectRepository(BookAuthor)
    private readonly bookAuthorRepository: Repository<BookAuthor>,
  ) { }

  async findAll(search?: string) {
    const query = this.authorRepository.createQueryBuilder('author');

    if (search?.trim()) {
      query.where('author.name LIKE :search', {
        search: `%${search.trim()}%`,
      });
    }

    const authors = await query
      .orderBy('author.author_id', 'DESC')
      .getMany();

    return {
      data: authors.map((author) => ({
        id: author.author_id,
        name: author.name,
        biography: author.biography,
        createdAt: author.created_at,
        updatedAt: author.updated_at,
      })),
      total: authors.length,
    };
  }

  async findOne(id: string) {
    this.validateId(id);

    const author = await this.authorRepository.findOne({
      where: { author_id: id },
    });

    if (!author) {
      throw new NotFoundException('Không tìm thấy tác giả');
    }

    return { data: author };
  }

  async create(dto: CreateAuthorDto) {
    const existing = await this.authorRepository.findOne({
      where: { name: dto.name.trim() },
    });

    if (existing) {
      throw new ConflictException('Tên tác giả đã tồn tại');
    }

    const author = this.authorRepository.create({
      ...dto,
      name: dto.name.trim(),
    });

    const saved = await this.authorRepository.save(author);

    return {
      data: saved,
      message: 'Author created successfully',
    };
  }

  async update(id: string, dto: UpdateAuthorDto) {
    this.validateId(id);

    const author = await this.authorRepository.findOne({
      where: { author_id: id },
    });

    if (!author) {
      throw new NotFoundException('Không tìm thấy tác giả');
    }

    if (dto.name !== undefined) {
      const name = dto.name.trim();

      const existing = await this.authorRepository.findOne({
        where: { name },
      });

      if (existing && existing.author_id !== id) {
        throw new ConflictException('Tên tác giả đã tồn tại');
      }

      author.name = name;
    }

    if (dto.biography !== undefined) {
      author.biography = dto.biography;
    }

    const saved = await this.authorRepository.save(author);

    return {
      data: saved,
      message: 'Author updated successfully',
    };
  }

  async remove(id: string) {
    this.validateId(id);

    const author = await this.authorRepository.findOne({
      where: { author_id: id },
    });

    if (!author) {
      throw new NotFoundException('Không tìm thấy tác giả');
    }

    const bookCount = await this.bookAuthorRepository.count({
      where: { author_id: id },
    });

    if (bookCount > 0) {
      throw new ConflictException(
        'Không thể xóa tác giả vì vẫn còn sách liên kết với tác giả này',
      );
    }

    await this.authorRepository.remove(author);

    return {
      message: 'Author deleted successfully',
    };
  }

  private validateId(id: string) {
    if (!/^[1-9]\d*$/.test(id)) {
      throw new BadRequestException('ID tác giả không hợp lệ');
    }
  }
}