// Shows an ApiError: the main message plus the details the API sent
// (validation fields, insufficient stock items, ...)
export default function ErrorMessage({ error }) {
  if (!error) return null;

  const { details } = error;
  let lines = [];
  if (Array.isArray(details)) {
    // validation: [{ field, message }]
    lines = details.map((d) => `${d.field.replace(/^(body|query|params)\./, '')}: ${d.message}`);
  } else if (details?.items) {
    // insufficient stock: { items: [{ name, requested, available }] }
    lines = details.items.map((i) => `${i.name}: requested ${i.requested}, only ${i.available} left`);
  }

  return (
    <div className="alert alert-error" role="alert">
      <strong>{error.message}</strong>
      {lines.length > 0 && (
        <ul>
          {lines.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
