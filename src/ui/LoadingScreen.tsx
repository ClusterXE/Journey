// Единый загрузочный экран: чёрный фон, синие огоньки, надпись по центру и колесо в правом нижнем углу.
// Используется и перед прологом, и при переходах между поверхностью и гротами.
import type { CSSProperties } from "react";

export function LoadingScreen({ text, className = "", style, onClick }: {
  text: string; className?: string; style?: CSSProperties; onClick?: () => void;
}) {
  return (
    <div className={`absolute inset-0 z-50 flex items-center justify-center bg-black ${className}`} style={style} onClick={onClick} role="status">
      <div className="kn-bokeh pointer-events-none absolute inset-x-0 top-[14%] bottom-[14%]" />
      <p className="kn-title relative -mt-[8vh] max-w-3xl px-8 text-center text-2xl leading-relaxed text-[#eceae4] md:text-[28px]">{text}</p>
      <span className="kn-crescent absolute right-[5%] bottom-[11%]" />
    </div>
  );
}
