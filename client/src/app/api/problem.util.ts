import { HttpErrorResponse } from '@angular/common/http';
import { Problem } from '../../generated/model/models';

/** The server's own explanation of a failed request, or undefined when it gave none. */
export function problemDetail(error: unknown): string | undefined {
  if (!(error instanceof HttpErrorResponse)) return undefined;
  const problem = error.error as Problem | null;
  return problem?.detail;
}
