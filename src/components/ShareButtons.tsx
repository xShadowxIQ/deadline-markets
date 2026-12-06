import { useState } from "react";
import { Check, Copy, Send, Share2 } from "lucide-react";

export function buildShareLinks(marketUrl: string, text: string) {
  return {
    x: `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(marketUrl)}`,
    telegram: `https://t.me/share/url?url=${encodeURIComponent(marketUrl)}&text=${encodeURIComponent(text)}`,
  };
}

export function ShareButtons({ marketUrl, text, label = "SHARE THIS MARKET" }: { marketUrl: string; text: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  const links = buildShareLinks(marketUrl, text);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(marketUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return <div className="share-row">
    <span className="share-label"><Share2 size={14} /> {label}</span>
    <button className="share-button" onClick={() => void copy()} aria-label={copied ? "Copied" : "Copy link"}>
      {copied ? <Check size={14} /> : <Copy size={14} />}{copied ? "Copied" : "Copy link"}
    </button>
    <a className="share-button" href={links.x} target="_blank" rel="noreferrer" aria-label="Share on X">
      <Send size={14} /> Share on X
    </a>
    <a className="share-button" href={links.telegram} target="_blank" rel="noreferrer" aria-label="Share on Telegram">
      <Send size={14} /> Share on Telegram
    </a>
  </div>;
}
