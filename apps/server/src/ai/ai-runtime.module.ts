import { Global, Module } from '@nestjs/common';
import { createCliModelCatalog } from '@relay/ai';
import { type AiModelCatalog, type Clock, type Logger, PORT_TOKENS } from '@relay/engine';
import { SERVER_CONFIG, type ServerConfig } from '../config/server-config';
import { createServerCliDetector } from './ai-cli-detector';
import { createServerAiRunnerRegistry } from './ai-runner-registry.factory';
import { LocalServerUrl } from './mcp/local-server-url';
import { MailToolsTokenService } from './mcp/mail-tools-token.service';
import { ServerMailToolsResolver } from './mcp/server-mail-tools-resolver';

@Global()
@Module({
  providers: [
    {
      provide: PORT_TOKENS.AiModelCatalog,
      inject: [SERVER_CONFIG, PORT_TOKENS.Clock, PORT_TOKENS.Logger],
      useFactory: (config: ServerConfig, clock: Clock, logger: Logger): AiModelCatalog =>
        createCliModelCatalog({ detector: createServerCliDetector(config), clock, logger }),
    },
    {
      provide: PORT_TOKENS.AiRunnerRegistry,
      inject: [SERVER_CONFIG, PORT_TOKENS.AiModelCatalog],
      useFactory: (config: ServerConfig, models: AiModelCatalog) =>
        createServerAiRunnerRegistry(config, models),
    },
    LocalServerUrl,
    MailToolsTokenService,
    ServerMailToolsResolver,
  ],
  exports: [
    PORT_TOKENS.AiModelCatalog,
    PORT_TOKENS.AiRunnerRegistry,
    MailToolsTokenService,
    ServerMailToolsResolver,
  ],
})
export class AiRuntimeModule {}
