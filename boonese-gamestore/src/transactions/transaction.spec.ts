import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../app.module';
import { SqliteService } from '../database/sqlite.service';

describe('Boonese Gaming API Tests', () => {
  let app: INestApplication;
  let sqliteService: SqliteService;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    await app.init();

    sqliteService = moduleFixture.get<SqliteService>(SqliteService);
  });

  afterAll(async () => {
    await app.close();
  });

  it('should return 404 when requesting a game that does not exist', async () => {
    const getRes = await request(app.getHttpServer()).get('/games/99999');
    expect(getRes.status).toBe(404);

    const purchaseRes = await request(app.getHttpServer())
      .post('/transactions/purchase')
      .send({ userId: 2, gameId: 99999 });
    expect(purchaseRes.status).toBe(404);
  });

  it('should successfully purchase a game and mark the key as SOLD', async () => {
    const gameInsert = await sqliteService.run(
      'INSERT INTO games (name, description, price) VALUES (?, ?, ?)',
      ['Test Purchase Game', 'Temp game for Jest', 100000],
    );
    const testGameId = gameInsert.lastID;
    const testKeyCode = `TEST-KEY-${Date.now()}`;

    await sqliteService.run(
      'INSERT INTO game_keys (game_id, key_code, status) VALUES (?, ?, ?)',
      [testGameId, testKeyCode, 'AVAILABLE'],
    );

    try {
      const res = await request(app.getHttpServer())
        .post('/transactions/purchase')
        .send({ userId: 2, gameId: testGameId });

      expect(res.status).toBe(201);
      expect(res.body.key).toBe(testKeyCode);

      const keyInDb = await sqliteService.get<{ status: string }>(
        'SELECT status FROM game_keys WHERE key_code = ?',
        [res.body.key],
      );

      expect(keyInDb?.status).toBe('SOLD');
    } finally {
      await sqliteService.run('DELETE FROM transactions WHERE game_id = ?', [
        testGameId,
      ]);
      await sqliteService.run('DELETE FROM game_keys WHERE game_id = ?', [
        testGameId,
      ]);
      await sqliteService.run('DELETE FROM games WHERE id = ?', [testGameId]);
    }
  });

  it('should return 400 and create no transaction when game is out of stock', async () => {
    const gameInsert = await sqliteService.run(
      'INSERT INTO games (name, description, price) VALUES (?, ?, ?)',
      ['Out of Stock Game', 'Temp game with no available keys', 100000],
    );

    const outOfStockGameId = gameInsert.lastID;
    const soldKeyCode = `SOLD-KEY-${Date.now()}`;

    await sqliteService.run(
      'INSERT INTO game_keys (game_id, key_code, status) VALUES (?, ?, ?)',
      [outOfStockGameId, soldKeyCode, 'SOLD'],
    );

    try {
      const beforeTx = await sqliteService.get<{ count: number }>(
        'SELECT COUNT(*) as count FROM transactions',
      );

      const res = await request(app.getHttpServer())
        .post('/transactions/purchase')
        .send({ userId: 2, gameId: outOfStockGameId });
      expect(res.status).toBe(400);

      const afterTx = await sqliteService.get<{ count: number }>(
        'SELECT COUNT(*) as count FROM transactions',
      );

      expect(afterTx?.count).toBe(beforeTx?.count);
    } finally {
      await sqliteService.run('DELETE FROM transactions WHERE game_id = ?', [
        outOfStockGameId,
      ]);
      await sqliteService.run('DELETE FROM game_keys WHERE game_id = ?', [
        outOfStockGameId,
      ]);
      await sqliteService.run('DELETE FROM games WHERE id = ?', [
        outOfStockGameId,
      ]);
    }
  });
});
