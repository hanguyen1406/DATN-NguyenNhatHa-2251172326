"use client";

import Link from "next/link";
import { useForm, SubmitHandler } from "react-hook-form";
import { yupResolver } from "@hookform/resolvers/yup";
import * as yup from "yup";

import { useAuth } from "@/hooks/useAuth";
import { Constants } from "@/constants";
import { Utils } from "@/utils";

interface ISignupForm {
  username: string;
  displayName?: string;
  email?: string;
  password: string;
  confirmPassword: string;
  acceptTerms: boolean;
}

const signupSchema = yup.object().shape({
  username: yup
    .string()
    .trim()
    .matches(
      /^[A-Za-z0-9_.-]{3,50}$/,
      "Tên đăng nhập có 3–50 ký tự, chỉ gồm chữ, số, _, . hoặc -",
    )
    .required("Vui lòng nhập tên đăng nhập"),
  displayName: yup
    .string()
    .trim()
    .max(80, "Tên hiển thị không quá 80 ký tự")
    .optional(),
  email: yup
    .string()
    .trim()
    .email("Email không hợp lệ")
    .optional(),
  password: yup
    .string()
    .min(8, "Mật khẩu ít nhất 8 ký tự")
    .max(100, "Mật khẩu không quá 100 ký tự")
    .required("Vui lòng nhập mật khẩu"),
  confirmPassword: yup
    .string()
    .oneOf([yup.ref("password")], "Nhập lại mật khẩu không khớp")
    .required("Vui lòng nhập lại mật khẩu"),
  acceptTerms: yup
    .boolean()
    .oneOf([true], "Vui lòng đồng ý với điều khoản dịch vụ")
    .required("Vui lòng đồng ý với điều khoản dịch vụ"),
});

export default function SignUpForm() {
  const { register: registerAccount } = useAuth({
    middleware: "guest",
  });

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ISignupForm>({
    resolver: yupResolver(signupSchema),
    defaultValues: {
      username: "",
      displayName: "",
      email: "",
      password: "",
      confirmPassword: "",
      acceptTerms: false,
    },
  });

  const onSubmit: SubmitHandler<ISignupForm> = async (data) => {
    try {
      await registerAccount({
        username: data.username,
        password: data.password,
        displayName: data.displayName,
        email: data.email,
      });
    } catch (error) {
      Utils.Error.handleError(error);
    }
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="text-start">
      <div className="grid grid-cols-1">
        <div className="mb-4">
          <label className="font-semibold" htmlFor="RegisterUsername">
            Tên đăng nhập:
          </label>
          <input
            id="RegisterUsername"
            type="text"
            autoComplete="username"
            className="form-input mt-3 h-10 w-full rounded border border-gray-200 bg-transparent px-3 py-2 outline-none focus:border-indigo-600 focus:ring-0 dark:border-gray-800 dark:bg-slate-900 dark:text-slate-200 dark:focus:border-indigo-600"
            placeholder="vd. doc_gia_24h"
            {...register("username")}
          />
          {errors.username && <p>{errors.username.message}</p>}
        </div>
        <div className="mb-4">
          <label className="font-semibold" htmlFor="RegisterDisplayName">
            Tên hiển thị:
          </label>
          <input
            id="RegisterDisplayName"
            type="text"
            autoComplete="nickname"
            className="form-input mt-3 h-10 w-full rounded border border-gray-200 bg-transparent px-3 py-2 outline-none focus:border-indigo-600 focus:ring-0 dark:border-gray-800 dark:bg-slate-900 dark:text-slate-200 dark:focus:border-indigo-600"
            placeholder="Tên hiển thị của bạn"
            {...register("displayName")}
          />
          {errors.displayName && <p>{errors.displayName.message}</p>}
        </div>
        <div className="mb-4">
          <label className="font-semibold" htmlFor="RegisterEmail">
            Email (không bắt buộc):
          </label>
          <input
            id="RegisterEmail"
            type="email"
            autoComplete="email"
            className="form-input mt-3 h-10 w-full rounded border border-gray-200 bg-transparent px-3 py-2 outline-none focus:border-indigo-600 focus:ring-0 dark:border-gray-800 dark:bg-slate-900 dark:text-slate-200 dark:focus:border-indigo-600"
            placeholder="name@example.com"
            {...register("email")}
          />
          {errors.email && <p>{errors.email.message}</p>}
        </div>
        <div className="mb-4">
          <label className="font-semibold" htmlFor="RegisterPassword">
            Mật khẩu:
          </label>
          <input
            id="RegisterPassword"
            type="password"
            autoComplete="new-password"
            className="form-input mt-3 h-10 w-full rounded border border-gray-200 bg-transparent px-3 py-2 outline-none focus:border-indigo-600 focus:ring-0 dark:border-gray-800 dark:bg-slate-900 dark:text-slate-200 dark:focus:border-indigo-600"
            placeholder="Ít nhất 8 ký tự"
            {...register("password")}
          />
          {errors.password && <p>{errors.password.message}</p>}
        </div>
        <div className="mb-4">
          <label className="font-semibold" htmlFor="RegisterConfirmPassword">
            Nhập lại mật khẩu:
          </label>
          <input
            id="RegisterConfirmPassword"
            type="password"
            autoComplete="new-password"
            className="form-input mt-3 h-10 w-full rounded border border-gray-200 bg-transparent px-3 py-2 outline-none focus:border-indigo-600 focus:ring-0 dark:border-gray-800 dark:bg-slate-900 dark:text-slate-200 dark:focus:border-indigo-600"
            placeholder="Nhập lại mật khẩu"
            {...register("confirmPassword")}
          />
          {errors.confirmPassword && (
            <p>{errors.confirmPassword.message}</p>
          )}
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
            type="submit"
            className="inline-block w-full rounded-md border border-indigo-600 bg-indigo-600 px-5 py-2 text-center align-middle text-base tracking-wide text-white duration-500 hover:border-indigo-700 hover:bg-indigo-700"
            disabled={isSubmitting}
          >
            {isSubmitting ? "Đang đăng ký..." : "Đăng ký"}
          </button>
        </div>
        <div className="mb-4 text-center">
          Khi đăng ký, đồng nghĩa với việc bạn đồng ý với{" "}
          <Link
            href={Constants.Routes.termsOfService}
            className="text-indigo-600 hover:text-indigo-800"
            target="_blank"
            rel="noopener noreferrer"
          >
            điều khoản dịch vụ
          </Link>{" "}
          của chúng tôi.
        </div>
        <div className="text-center">
          <span className="me-2 text-slate-400">Đã có tài khoản?</span>{" "}
          <Link
            href={Constants.Routes.login}
            className="inline-block font-bold text-black dark:text-white"
          >
            Đăng nhập
          </Link>
        </div>
      </div>
    </form>
  );
}
