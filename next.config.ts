import type { NextConfig } from "next";
import { version } from "./package.json";

const nextConfig: NextConfig = {
  // 홈 화면 아래에 보이는 버전. package.json의 version만 올리면 됩니다.
  env: { NEXT_PUBLIC_APP_VERSION: version },
};

export default nextConfig;
