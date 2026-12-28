import "./globals.css";
import type { ReactNode } from "react";

export const metadata = {
  title: "彩研所 — 彩票数据研究实验室",
  metadataBase: new URL("https://caixuanhao.onrender.com"),
  icons: { icon: "favicon.png", apple: "og.png" },
  openGraph: {
    title: "彩研所 — 彩票数据研究实验室",
    description: "双色球与大乐透历史数据、统计、候选生成与滚动回测。评分不是中奖概率。",
    images: [{ url: "/og.jpg", width: 1200, height: 630 }],
    type: "website",
  },
  description: "双色球与大乐透历史数据、统计、候选生成与滚动回测。评分不是中奖概率。",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="zh-CN">
      <body>{children}</body>
    </html>
  );
}
