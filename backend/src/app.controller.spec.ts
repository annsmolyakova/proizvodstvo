import { Test, TestingModule } from '@nestjs/testing';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { PrismaService } from './prisma/prisma.service.js';

describe('AppController', () => {
  let appController: AppController;

  const prismaMock = {
    user: {
      count: vi.fn().mockResolvedValue(0),
    },
  };

  beforeEach(async () => {
    prismaMock.user.count.mockResolvedValue(0);

    const app: TestingModule = await Test.createTestingModule({
      controllers: [AppController],
      providers: [
        AppService,
        {
          provide: PrismaService,
          useValue: prismaMock,
        },
      ],
    }).compile();

    appController = app.get<AppController>(AppController);
  });

  describe('root', () => {
    it('should return application status and users count', async () => {
      await expect(appController.getHello()).resolves.toEqual({
        application: 'ProdMaster API',
        status: 'running',
        database: 'connected',
        usersCount: 0,
      });

      expect(prismaMock.user.count).toHaveBeenCalledOnce();
    });
  });
});