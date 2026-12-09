type ErrorLike = { message: string; code?: string };
type Ok<T> = { data: T; error: null };
type Err = { data: unknown; error: ErrorLike };

/** Turn a supabase-js result into its data, or throw one Error with a readable message. */
export function unwrap<T>(result: Ok<T> | Err): T {
  if (result.error) {
    const error = new Error(result.error.message) as Error & { code?: string };
    error.code = result.error.code;
    throw error;
  }
  return result.data as T;
}
