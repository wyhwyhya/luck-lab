import "./globals.css";
import type { ReactNode } from "react";

export const metadata = {
  title: "LUCK LAB — 个人彩票数据研究实验室",
  description: "双色球与大乐透历史数据、统计、候选生成与滚动回测。评分不是中奖概率。",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="zh-CN">
      <body>{children}</body>
    </html>
  );
}
