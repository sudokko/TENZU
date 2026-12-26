"use client";

/* ヘッダーのカートバッジ（旧ハードコード「カート (0)」の置き換え）。
   件数はクライアント状態。hydration 前（ready=false）は 0 表示で SSR と一致。 */

import { useCart } from "./CartContext";

export default function CartBadge() {
  const { count, ready } = useCart();
  const n = ready ? count : 0;
  return (
    <a className="cart-button" href="/cart" aria-label={`カート（${n} 冊）`}>
      <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" stroke="currentColor" fill="none" strokeWidth="1.6" strokeLinejoin="round">
        <path d="M1 3h3l3.5 13h12L22 6H5" /><circle cx="9" cy="20" r="1.3" /><circle cx="18" cy="20" r="1.3" />
      </svg>
      カート{n > 0 && ` (${n})`}
    </a>
  );
}
