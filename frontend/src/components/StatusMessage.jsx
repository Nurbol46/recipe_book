export default function StatusMessage({
  children,
  variant = "info",
  compact = false,
  className = "",
}) {
  const classes = [
    "status-message",
    variant === "error" ? "error-message" : "",
    compact ? "status-message-compact" : "",
    className,
  ].filter(Boolean).join(" ");

  return (
    <p
      className={classes}
      role={variant === "error" ? "alert" : "status"}
    >
      {children}
    </p>
  );
}
