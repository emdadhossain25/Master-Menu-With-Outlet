import AppError from '../utils/AppError.js';

// Route-level validation, used like:
//   router.post('/', validate({ body: createSchema }), controller.create)
//
// Each part (params / query / body) is checked with its zod schema.
// The CLEANED values (trimmed strings, "5" coerced to 5, unknown keys rejected)
// are put on req.valid, so controllers never touch raw user input.
//
// Why req.valid and not overwrite req.query? In Express 5 req.query is a
// read-only getter, assigning to it throws.
export function validate(schemas) {
  return (req, res, next) => {
    const valid = {};
    const issues = [];

    for (const part of ['params', 'query', 'body']) {
      if (!schemas[part]) continue;
      const result = schemas[part].safeParse(req[part] ?? {});
      if (result.success) {
        valid[part] = result.data;
      } else {
        for (const issue of result.error.issues) {
          issues.push({ field: [part, ...issue.path].join('.'), message: issue.message });
        }
      }
    }

    if (issues.length > 0) {
      return next(AppError.badRequest('Validation failed', issues));
    }

    req.valid = valid;
    next();
  };
}
