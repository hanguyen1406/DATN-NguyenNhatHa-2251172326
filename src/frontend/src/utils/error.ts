import { isAxiosError } from "axios";
import { toast } from "react-toastify";

export class ErrorHandlerUtils {
  handleError = (error: any, message?: string) => {
    console.error(error);
    if (isAxiosError(error)) {
      const serverMessage =
        error.response?.data?.message || error.response?.data?.error;
      if (typeof serverMessage === "string" && serverMessage.trim()) {
        toast.error(serverMessage);
        return;
      }
    }
    if (message) {
      toast.error(message);
      return;
    }
    let resolved = "Đã có lỗi xảy ra";
    if (isAxiosError(error)) {
      resolved = error.response?.data?.message || error.message;
    } else if (typeof error === "string") {
      resolved = error;
    }
    toast.error(resolved);
  };
}
