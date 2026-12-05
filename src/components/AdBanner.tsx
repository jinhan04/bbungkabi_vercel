"use client";

import { useState } from "react";

/** 쿠팡 파트너스 배너. 대가성 고지 문구는 필수입니다. */
export function AdBanner() {
  const [open, setOpen] = useState(true);
  return (
    <div className="w-full flex flex-col items-center">
      <button onClick={() => setOpen(!open)} className="text-[11px] font-bold text-gray-400 mb-1">
        {open ? "광고 닫기 ▼" : "광고 보기 ▲"}
      </button>
      {open && (
        <>
          <a href="https://link.coupang.com/a/cvkq2m" target="_blank" rel="noopener sponsored" referrerPolicy="unsafe-url">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="https://ads-partners.coupang.com/banners/868527?subId=&traceId=V0-301-879dd1202e5c73b2-I868527&w=728&h=90"
              alt="쿠팡 광고 배너"
              className="w-full max-w-[728px] h-auto rounded-md"
            />
          </a>
          <p className="mt-1 text-[10px] text-gray-400 text-center">
            이 서비스는 쿠팡 파트너스 활동의 일환으로, 이에 따른 일정액의 수수료를 제공받습니다.
          </p>
        </>
      )}
    </div>
  );
}
