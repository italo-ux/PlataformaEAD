import { Transform, Type } from 'class-transformer';
import {
  IsInt,
  IsUUID,
  IsArray,
  IsBoolean,
  IsEnum,
  IsNumber,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUrl,
  MaxLength,
  Max,
  Min,
  ArrayMinSize,
  ValidateNested,
  Equals,
} from 'class-validator';
import { AulaTipo } from '../aula.entity';
import { QUIZ_PASS_PERCENTAGE } from '../quiz-policy';

export class AlternativaQuestionarioDto {
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @IsNotEmpty()
  texto!: string;
  @IsBoolean() correta!: boolean;
}

export class PerguntaQuestionarioDto {
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @IsNotEmpty()
  enunciado!: string;
  @Type(() => Number) @IsInt() @Min(1) pontos!: number;
  @IsArray()
  @ArrayMinSize(2)
  @ValidateNested({ each: true })
  @Type(() => AlternativaQuestionarioDto)
  alternativas!: AlternativaQuestionarioDto[];
}

export class QuestionarioDto {
  @Type(() => Number)
  @IsNumber()
  @Equals(QUIZ_PASS_PERCENTAGE, {
    message: `nota_minima deve ser ${QUIZ_PASS_PERCENTAGE}`,
  })
  nota_minima!: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'max_tentativas deve ser um número inteiro' })
  @Min(1, { message: 'max_tentativas deve ser no mínimo 1' })
  max_tentativas?: number | null;

  @IsOptional() @Type(() => Number) @IsInt() @Min(0) pontos_base?: number;
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => PerguntaQuestionarioDto)
  perguntas!: PerguntaQuestionarioDto[];
}

export class PdfAttachmentDto {
  @IsString() @IsNotEmpty() @MaxLength(255) nome_arquivo!: string;
  @IsString() @IsNotEmpty() dados_base64!: string;
}

export class CreateAulaDto {
  @IsOptional() @IsUUID('4') id_modulo?: string;
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  titulo!: string;

  @IsOptional()
  @IsString()
  descricao?: string;

  @IsOptional()
  @IsEnum(AulaTipo)
  tipo?: AulaTipo;

  @IsOptional()
  @IsUrl({ protocols: ['http', 'https'], require_protocol: true })
  @MaxLength(500)
  url_video?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(86400)
  duracao_segundos?: number;

  @IsOptional()
  @ValidateNested()
  @Type(() => QuestionarioDto)
  questionario?: QuestionarioDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => PdfAttachmentDto)
  pdf_arquivo?: PdfAttachmentDto;
}
