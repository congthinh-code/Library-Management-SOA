import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { MessagePattern, Payload } from '@nestjs/microservices';
import {
  ApiBearerAuth,
  ApiHeader,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import {
  AuthContext,
  LoanAccessGuard,
} from '../../common/guards/loan-access.guard.js';
import { CreateLoanDto } from './dto/create-loan.dto.js';
import { CreateLoanEnvelopeResponseDto } from './dto/loan-response.dto.js';
import { QueryLoansDto } from './dto/query-loans.dto.js';
import { LoansService } from './loans.service.js';

@ApiTags('Loans (Mượn / Trả sách & Lịch sử)')
@ApiBearerAuth()
@Controller('loans')
export class LoansController {
  constructor(private readonly loansService: LoansService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: 'Tạo phiếu mượn sách mới',
    description:
      'Kiểm tra độc giả (Reader Service), kiểm tra điều kiện mượn (tối đa 5 cuốn, không quá hạn, không nợ phạt), kiểm tra và xác nhận bản sao sách (Catalog Service), tạo phiếu mượn kèm chi tiết.',
  })
  @ApiHeader({
    name: 'Idempotency-Key',
    required: false,
    description:
      'Mã định danh duy nhất của request (UUID) để tránh tạo trùng phiếu mượn khi mạng lỗi/retry',
  })
  @ApiResponse({
    status: 201,
    description: 'Tạo phiếu mượn sách thành công',
    type: CreateLoanEnvelopeResponseDto,
  })
  @ApiResponse({
    status: 400,
    description: 'Dữ liệu đầu vào không hợp lệ hoặc thẻ độc giả không hoạt động',
  })
  @ApiResponse({
    status: 404,
    description: 'Không tìm thấy độc giả hoặc bản sao sách',
  })
  @ApiResponse({
    status: 409,
    description: 'Bản sao sách không ở trạng thái AVAILABLE hoặc đang được mượn',
  })
  @ApiResponse({
    status: 422,
    description:
      'Vi phạm quy tắc nghiệp vụ (quá 5 cuốn, đang quá hạn hoặc nợ tiền phạt)',
  })
  async createLoanHttp(
    @Body() createLoanDto: CreateLoanDto,
    @Headers('idempotency-key') idempotencyKey?: string,
    @Headers('authorization') authHeader?: string,
  ): Promise<CreateLoanEnvelopeResponseDto> {
    return this.loansService.createLoan(
      createLoanDto,
      idempotencyKey,
      authHeader,
    );
  }

  @Get()
  @UseGuards(LoanAccessGuard)
  @ApiOperation({
    summary: 'Danh sách khoản mượn (hỗ trợ phân trang và bộ lọc đa điều kiện)',
  })
  async findAll(
    @Query() query: QueryLoansDto,
    @Req() req: { authContext: AuthContext },
  ) {
    return this.loansService.findAllLoans(query, req.authContext);
  }

  @Get('reader/:readerId')
  @UseGuards(LoanAccessGuard)
  @ApiOperation({
    summary: 'Tra cứu toàn bộ lịch sử hoạt động mượn sách của độc giả',
  })
  async findByReader(
    @Param('readerId', ParseIntPipe) readerId: number,
    @Query() query: QueryLoansDto,
    @Req() req: { authContext: AuthContext },
    @Headers('authorization') authHeader?: string,
  ) {
    return this.loansService.getReaderLoanHistory(
      readerId,
      query,
      req.authContext,
      authHeader,
    );
  }

  @Get(':id')
  @UseGuards(LoanAccessGuard)
  @ApiOperation({
    summary: 'Chi tiết một khoản mượn',
  })
  async findOne(
    @Param('id') id: string,
    @Req() req: { authContext: AuthContext },
    @Headers('authorization') authHeader?: string,
  ) {
    return this.loansService.findOneLoan(id, req.authContext, authHeader);
  }

  // Hỗ trợ API Gateway gọi xuống thông qua TCP Microservice
  @MessagePattern({ cmd: 'create_loan' })
  async createLoanTcp(
    @Payload()
    payload: CreateLoanDto & {
      idempotencyKey?: string;
      authorization?: string;
    },
  ): Promise<CreateLoanEnvelopeResponseDto> {
    const { idempotencyKey, authorization, ...dto } = payload;
    return this.loansService.createLoan(dto, idempotencyKey, authorization);
  }
}