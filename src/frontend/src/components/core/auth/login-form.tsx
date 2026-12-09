"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useForm, SubmitHandler } from "react-hook-form";
import * as yup from "yup";

import { yupResolver } from "@hookform/resolvers/yup";
import { useAuth } from "@/hooks/useAuth";
import { Constants } from "@/constants";
import { Utils } from "@/utils";

interface ILoginForm {
  username: string;
  password: string;
  acceptTerms: boolean;
}

const loginSchema = yup.object().shape({
  username: yup
    .string()
    .trim()
    .required("Vui lòng nhập tên đăng nhập"),
  password: yup
    .string()
    .required("Vui lòng nhập mật khẩu"),
  acceptTerms: yup
    .boolean()
    .oneOf([true], "Vui lòng đồng ý với điều khoản dịch vụ")
    .required("Vui lòng đồng ý với điều khoản dịch vụ"),
});

export default function LoginForm() {
  const searchParams = useSearchParams();

  const { login } = useAuth({
    middleware: "guest",
    redirectIfAuthenticated:
      searchParams.get("redirectUrl") || Constants.Routes.nettrom.index,
  });

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ILoginForm>({
    resolver: yupResolver(loginSchema),
    defaultValues: {
      username: "",
      password: "",
      acceptTerms: false,
    },
  });

  const onSubmit: SubmitHandler<ILoginForm> = async (data) => {
    try {
      await login({
        username: data.username,
        password: data.password,
      });
    } catch (error) {
      Utils.Error.handleError(error);
    }
  };

  return (
    <form className="text-start" onSubmit={handleSubmit(onSubmit)}>
      <div className="grid grid-cols-1">
        <div className="mb-4">
          <label className="font-semibold" htmlFor="LoginUsername">
            Tên đăng nhập:
          </label>
          <input
            id="LoginUsername"
            type="text"
            autoComplete="username"
            className="form-input mt-3 h-10 w-full rounded border border-gray-200 bg-transparent px-3 py-2 outline-none focus:border-indigo-600 focus:ring-0 dark:border-gray-800 dark:bg-slate-900 dark:text-slate-200 dark:focus:border-indigo-600"
            placeholder="Nhập tên đăng nhập"
            {...register("username")}
          />
          {errors.username && <p>{errors.username.message}</p>}
        </div>
        <div className="mb-4">
          <label className="font-semibold" htmlFor="LoginPassword">
            Mật khẩu:
          </label>
          <input
            id="LoginPassword"
            type="password"
            autoComplete="current-password"
            className="form-input mt-3 h-10 w-full rounded border border-gray-200 bg-transparent px-3 py-2 outline-none focus:border-indigo-600 focus:ring-0 dark:border-gray-800 dark:bg-slate-900 dark:text-slate-200 dark:focus:border-indigo-600"
            placeholder="******"
            {...register("password")}
          />
          {errors.password && <p>{errors.password.message}</p>}
        </div>
        <div className="mb-4">
          <p className="mb-0 text-slate-400">
            <Link
              href={Constants.Routes.forgotPassword}
              className="text-slate-400"
            >
              Quên mật khẩu?
            </Link>
          </p>
        </div>
        <div className="mb-4">
          <div className="mb-0 flex w-full items-center">
            <input
              className="form-checkbox me-2 rounded border-gray-200 text-indigo-600 focus:border-indigo-300 focus:ring focus:ring-indigo-200 focus:ring-opacity-50 focus:ring-offset-0 dark:border-gray-800"
              type="checkbox"
              id="AcceptTerms"
              {...register("acceptTerms")}
            />
            <label
              className="form-check-label text-slate-400"
              htmlFor="AcceptTerms"
            >
              Đồng ý với{" "}
              <Link
                href={Constants.Routes.termsOfService}
                className="text-indigo-600 hover:text-indigo-800"
                target="_blank"
                rel="noopener noreferrer"
              >
                điều khoản dịch vụ
              </Link>
            </label>
          </div>
          {errors.acceptTerms && (
            <p className="mt-1 text-sm text-red-500">
              {errors.acceptTerms.message}
            </p>
          )}
        </div>
        <div className="mb-4">
          <button
            disabled={isSubmitting}
            type="submit"
            className="inline-block w-full rounded-md border border-indigo-600 bg-indigo-600 px-5 py-2 text-center align-middle text-base tracking-wide text-white duration-500 hover:border-indigo-700 hover:bg-indigo-700"
          >
            {isSubmitting ? "Đang đăng nhập..." : "Đăng nhập"}
          </button>
        </div>
        <div className="text-center">
          <span className="me-2 text-slate-400">Chưa có tài khoản?</span>{" "}
          <Link
            href={Constants.Routes.signup}
            className="inline-block font-bold text-black dark:text-white"
          >
            Đăng ký ngay
          </Link>
        </div>
      </div>
    </form>
  );
}
