export interface ProblemDetails {
  type: string;
  title: string;
  status: number;
  detail: string;
  instance: string;
}

/**
 * Base application error rendering RFC 9457 Problem Details payloads.
 */
export class AppError extends Error {
  public readonly type: string;
  public readonly title: string;
  public readonly statusCode: number;
  public readonly detail: string;

  constructor(options: {
    type: string;
    title: string;
    statusCode: number;
    detail: string;
  }) {
    super(options.detail);
    this.type = options.type;
    this.title = options.title;
    this.statusCode = options.statusCode;
    this.detail = options.detail;
  }

  public toProblemDetails(instance: string): ProblemDetails {
    return {
      type: this.type,
      title: this.title,
      status: this.statusCode,
      detail: this.detail,
      instance,
    };
  }
}

export class NotFoundError extends AppError {
  constructor(detail: string) {
    super({
      type: "https://api.shoppingmaps.app/errors/not-found",
      title: "Recurso não encontrado",
      statusCode: 404,
      detail,
    });
  }
}

export class ValidationError extends AppError {
  constructor(detail: string) {
    super({
      type: "https://api.shoppingmaps.app/errors/validation-error",
      title: "Parâmetros inválidos",
      statusCode: 400,
      detail,
    });
  }
}

export class InternalError extends AppError {
  constructor(detail = "Erro interno inesperado ao processar a solicitação.") {
    super({
      type: "https://api.shoppingmaps.app/errors/internal-error",
      title: "Erro interno do servidor",
      statusCode: 500,
      detail,
    });
  }
}
