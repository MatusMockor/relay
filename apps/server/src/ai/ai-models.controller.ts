import { Controller, Inject } from '@nestjs/common';
import { type AiModelCatalog, PORT_TOKENS } from '@relay/engine';
import { api } from '@relay/shared/api';
import type { AiRunnerModels } from '@relay/shared/domain';
import { ApiRoute } from '../http/api-route.decorator';

@Controller()
export class AiModelsController {
  constructor(@Inject(PORT_TOKENS.AiModelCatalog) private readonly catalog: AiModelCatalog) {}

  @ApiRoute(api.ai.models)
  list(): Promise<AiRunnerModels[]> {
    return this.catalog.list();
  }

  @ApiRoute(api.ai.refreshModels)
  refresh(): Promise<AiRunnerModels[]> {
    return this.catalog.refresh();
  }
}
