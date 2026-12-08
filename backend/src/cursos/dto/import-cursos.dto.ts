import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

export class ImportAulaDto {
  @IsString() @IsNotEmpty() @MaxLength(255) titulo!: string;
  @IsOptional() @IsString() @MaxLength(10000) descricao?: string;
  @IsIn(['video', 'link', 'imagem']) tipo!: 'video' | 'link' | 'imagem';
  @IsOptional() @IsString() @MaxLength(500) url?: string;
  @IsOptional() @IsString() @MaxLength(500) url_video?: string;
  @IsOptional() @IsInt() @Min(1) @Max(86400) duracao_segundos?: number;
}

export class ImportModuloDto {
  @IsString() @IsNotEmpty() @MaxLength(255) titulo!: string;
  @IsArray()
  @ArrayMaxSize(200)
  @ValidateNested({ each: true })
  @Type(() => ImportAulaDto)
  aulas!: ImportAulaDto[];
}

export class ImportCursoDto {
  @IsString() @IsNotEmpty() @MaxLength(255) nome!: string;
  @IsOptional() @IsString() @MaxLength(10000) descricao?: string;
  @IsOptional() @IsInt() @Min(0) @Max(2147483647) carga_horaria?: number;
  @IsOptional() @IsString() @MaxLength(255) categoria?: string;
  @IsOptional() @IsIn(['geral', 'funcionarios']) publico_alvo?: string;
  @IsArray()
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => ImportModuloDto)
  modulos!: ImportModuloDto[];
}

export class ImportCursosDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => ImportCursoDto)
  cursos!: ImportCursoDto[];
}
