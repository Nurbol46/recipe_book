export default function ErrorMessages({ messages, id }) {
  if (!messages?.length) {
    return null;
  }

  return (
    <ul className="form-errors" id={id} role="alert">
      {messages.map((message, index) => (
        <li key={`${message}-${index}`}>{message}</li>
      ))}
    </ul>
  );
}
