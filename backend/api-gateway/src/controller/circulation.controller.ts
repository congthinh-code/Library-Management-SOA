import { All, Controller, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import { CirculationProxyService } from '../service/circulation-proxy.service';

@Controller('circulation')
export class CirculationController {
  constructor(private readonly proxy: CirculationProxyService) {}

  @All('*path')
  async forward(@Req() req: Request, @Res() res: Response): Promise<void> {
    await this.proxy.forward(req, res);
  }
}
