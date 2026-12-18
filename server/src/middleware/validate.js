// validate(schema) checks req.body against a Zod schema before the controller runs.
// Bad input gets a 400 response listing each problem, so the form can show
// the message next to the right field.
export function validate(schema) {
  return (req, res, next) => {
    const result = schema.safeParse(req.body ?? {});
    if (!result.success) {
      return res.status(400).json({
        message: 'Please fix the highlighted fields',
        errors: result.error.issues.map((issue) => ({ field: issue.path.join('.'), message: issue.message })),
      });
    }
    req.body = result.data; // the cleaned data: trimmed, defaults filled in, unknown fields removed
    next();
  };
}
