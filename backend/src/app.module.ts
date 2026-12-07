import { Modulo } from './cursos/modulo.entity';
import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { AuthModule } from './auth/auth.module'; //importa o módulo de autentificação
import { TypeOrmModule } from '@nestjs/typeorm'; //integra o TypeORM ao NestJS, permitindo conexão com banco de dados
import { User } from './auth/user.entity'; //entidade que representa o banco de dados
import { CursosModule } from './cursos/cursos.module';
import { Curso } from './cursos/curso.entity';
import { Aula } from './cursos/aula.entity';
import { AulaPdf } from './cursos/aula-pdf.entity';
import { UsuariosModule } from './usuarios/usuarios.module';
import { Trilha } from './trilhas/trilha.entity';
import { TrilhaCurso } from './trilhas/trilha-curso.entity';
import { UsuarioTrilha } from './trilhas/usuario-trilha.entity';
import { TrilhasModule } from './trilhas/trilhas.module';
import { Address } from './auth/address.entity';
import { Matricula } from './jornada/matricula.entity';
import { ProgressoAula } from './jornada/progresso-aula.entity';
import { JornadaModule } from './jornada/jornada.module';
import { Certificado } from './certificados/certificado.entity';
import { CertificadosModule } from './certificados/certificados.module';
import {
  CertificateTemplate,
  CertificateTemplateAsset,
} from './certificados/certificate-template.entity';
import { CertificateSnapshotImage } from './certificados/certificate-snapshot-image.entity';
import { PlaybackSession } from './jornada/playback-session.entity';
import { APP_FILTER } from '@nestjs/core';
import { ApiExceptionFilter } from './common/api-exception.filter';
import {
  databaseTlsConfig,
  schemaSynchronizationEnabled,
} from './common/runtime-policy';
import {
  AlternativaQuestionario,
  PerguntaQuestionario,
  Questionario,
  RespostaQuestionario,
  TentativaQuestionario,
} from './cursos/questionario.entity';
import { DashboardModule } from './dashboard/dashboard.module';

@Module({
  imports: [
    TypeOrmModule.forRoot({
      type: 'postgres',
      host: process.env.DB_HOST ?? 'localhost',
      port: Number(process.env.DB_PORT ?? 5432),
      username: process.env.DB_USER ?? 'postgres',
      password: process.env.DB_PASSWORD ?? '',
      database: process.env.DB_NAME ?? 'plataforma_ead',
      ssl: databaseTlsConfig(),
      extra: {
        max: Number(process.env.DB_POOL_MAX ?? 5),
      },
      entities: [
        Modulo,
        User,
        Address,
        Curso,
        Aula,
        AulaPdf,
        Trilha,
        TrilhaCurso,
        UsuarioTrilha,
        Matricula,
        ProgressoAula,
        Certificado,
        CertificateTemplate,
        CertificateTemplateAsset,
        CertificateSnapshotImage,
        PlaybackSession,
        Questionario,
        PerguntaQuestionario,
        AlternativaQuestionario,
        TentativaQuestionario,
        RespostaQuestionario,
      ],
      synchronize: schemaSynchronizationEnabled(),
    }),
    AuthModule,
    CursosModule,
    UsuariosModule,
    TrilhasModule,
    JornadaModule,
    CertificadosModule,
    DashboardModule,
  ],
  controllers: [AppController],
  providers: [
    AppService,
    { provide: APP_FILTER, useClass: ApiExceptionFilter },
  ],
})
export class AppModule {}
