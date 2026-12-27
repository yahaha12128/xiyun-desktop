import { dismissToast, useToastStore } from './toast';
import './toast.css';

export function ToastHost() {
  const toasts = useToastStore((s) => s.toasts);
  if (!toasts.length) return null;

  return (
    <div className="toasts" data-interactive role="status" aria-live="polite">
      {toasts.map((item) => (
        <div key={item.id} className={`toast toast--${item.tone}`}>
          <span className="toast__msg">{item.message}</span>
          {item.action && (
            <button
              type="button"
              className="toast__action"
              onClick={() => {
                const action = item.action;
                dismissToast(item.id);
                action?.onClick();
              }}
            >
              {item.action.label}
            </button>
          )}
          <button
            type="button"
            className="toast__close"
            onClick={() => dismissToast(item.id)}
            aria-label="关闭提示"
          >
            ×
          </button>
        </div>
      ))}
    </div>
  );
}
