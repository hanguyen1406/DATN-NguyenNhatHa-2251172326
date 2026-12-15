import Link from "next/link";
import { Constants } from "@/constants";
import { Alert } from "../Alert";
import { Button } from "../Button";
import { FaCog, FaShieldAlt } from "react-icons/fa";
import { useState, useEffect } from "react";
import { sample } from "lodash";

const ALERTS = [
  <Alert
    key="security"
    classNames={{
      alert: "[&>svg]:text-emerald-400 text-emerald-300 bg-emerald-950/40 border-emerald-500/30",
    }}
    title="Truyen24h bảo vệ nội dung bằng Mã hóa Ma trận Hoán vị 2D, MinIO Presigned URL ngắn hạn và giải mã trên Canvas qua Obscura VM."
    action={
      <Link className="no-underline hover:no-underline" href={Constants.Routes.security}>
        <Button className="bg-emerald-600 hover:bg-emerald-500">Xem bảo mật VM</Button>
      </Link>
    }
    icon={<FaShieldAlt className="inline text-[18px]" />}
  />,
  <Alert
    key="settings"
    classNames={{
      alert: "[&>svg]:text-amber-400 text-amber-200 bg-amber-950/30 border-amber-500/30",
    }}
    title="Ảnh quá lớn? Bạn có thể điều chỉnh giới hạn chiều rộng trang truyện trong mục Cài đặt."
    icon={<FaCog className="inline text-[18px]" />}
  />,
];

export default function RandomAlert() {
  const [selectedAlert, setSelectedAlert] = useState<React.ReactElement | null>(null);

  useEffect(() => {
    const alert = sample(ALERTS);
    if (alert) {
      setSelectedAlert(alert);
    }
  }, []);

  if (typeof window === "undefined") {
    return null;
  }

  return selectedAlert;
}
