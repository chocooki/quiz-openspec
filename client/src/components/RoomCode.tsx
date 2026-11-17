// UI_SPEC §4.5：房間碼大卡；data-testid 只放在大字房間碼
export function RoomCode({ roomCode }: { roomCode: string }) {
  const joinUrl = `${window.location.host}/join?room=${roomCode}`;
  return (
    <section className="card roomcode-card" aria-label="房間碼">
      <p className="label">請學生輸入房間碼加入</p>
      <div data-testid="room-code" className="roomcode-big">{roomCode}</div>
      <p className="roomcode-url">
        加入網址 <code>{joinUrl}</code>
      </p>
    </section>
  );
}
