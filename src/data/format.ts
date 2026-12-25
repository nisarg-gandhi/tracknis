const ESC: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
/** Plain text with **bold** as HTML. Everything else is escaped. */
export const bold = (s: string) => s.replace(/[&<>"]/g, (c) => ESC[c]!).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
