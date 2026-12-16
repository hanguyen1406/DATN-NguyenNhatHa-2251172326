"use client";

import { AxiosError } from "axios";
import { useCallback } from "react";

export const ErrorDisplay = (props: { error?: any; refresh?: Function }) => {
  const refreshPage = useCallback(() => {
    if (typeof window !== "undefined") window.location.reload();
  }, []);

  console.error(props.error);
  let errorMessage = "Đã có lỗi xảy ra khi tải dữ liệu này";
  const error = props.error;
  if (error instanceof AxiosError) {
    errorMessage = error.response?.data?.message || error.message;
  } else if (error instanceof Error && error.message) {
    errorMessage = error.message;
  }

  return (
    <div className="flex flex-col items-center justify-center gap-2.5 text-center text-muted-foreground">
      <span>{errorMessage}</span>
      {props.refresh && (
        <button
          className="btn btn-warning"
          onClick={() => props.refresh!()}
        >
          Tải lại dữ liệu
        </button>
      )}
      <button
        className="btn btn-danger"
        onClick={() => refreshPage()}
      >
        Tải lại toàn bộ trang
      </button>
    </div>
  );
};
