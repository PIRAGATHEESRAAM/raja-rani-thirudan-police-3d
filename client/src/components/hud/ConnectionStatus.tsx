import { Wifi, WifiOff } from 'lucide-react';

interface ConnectionStatusProps {
  connected: boolean;
  serverStatus: string;
  onClick?: () => void;
  title?: string;
}

export function ConnectionStatus({
  connected,
  serverStatus,
  onClick,
  title,
}: ConnectionStatusProps) {
  const className = `inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-semibold backdrop-blur-md transition ${
    connected
      ? 'border-emerald-400/40 bg-emerald-950/70 text-emerald-200'
      : 'border-rose-400/40 bg-rose-950/70 text-rose-200'
  } ${onClick ? 'cursor-pointer hover:brightness-110 active:scale-95' : ''}`;

  const content = (
    <>
      {connected ? (
        <Wifi className="h-3.5 w-3.5 text-emerald-400" />
      ) : (
        <WifiOff className="h-3.5 w-3.5 text-rose-400" />
      )}
      <span>{serverStatus}</span>
    </>
  );

  if (onClick) {
    return (
      <button type="button" onClick={onClick} title={title} className={className}>
        {content}
      </button>
    );
  }

  return (
    <div title={title} className={className}>
      {content}
    </div>
  );
}
