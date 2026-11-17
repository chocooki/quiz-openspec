import { AlertIcon } from './icons';

// UI_SPEC §3：淡紅底、紅字 700、左側圓形驚嘆號；inline 用於加入頁欄位下方（§5.5）
export function ErrorBanner({ message, inline = false, id }: { message: string; inline?: boolean; id?: string }) {
  return (
    <div role="alert" data-testid="error-banner" id={id} className={inline ? 'error-banner inline' : 'error-banner'}>
      <AlertIcon />
      <span>{message}</span>
    </div>
  );
}
