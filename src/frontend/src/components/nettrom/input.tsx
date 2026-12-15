import { forwardRef } from "react";
import { omit } from "lodash";
import { DetailedHTMLProps, InputHTMLAttributes } from "react";
import { twMerge } from "tailwind-merge";

type Props = DetailedHTMLProps<
  InputHTMLAttributes<HTMLInputElement>,
  HTMLInputElement
> & {
  icon?: React.ReactNode;
};

const Input = forwardRef<HTMLInputElement, Props>((props, ref) => {
  return (
    <div className="relative">
      {props.icon ? (
        <div className="pointer-events-none absolute inset-y-0 start-0 flex items-center ps-3.5">
          <div className="h-4 w-4 text-neutral-400" aria-hidden="true">
            {props.icon}
          </div>
        </div>
      ) : null}
      <input
        ref={ref}
        className={twMerge(
          "block w-full rounded-lg border border-neutral-600 bg-neutral-900 px-3.5 py-2 text-sm leading-5 text-neutral-100 placeholder:text-neutral-400 focus:border-web-title focus:outline-none focus:ring-1 focus:ring-web-title disabled:cursor-not-allowed disabled:opacity-60 [color-scheme:dark]",
          props.icon && "ps-10",
          props.className,
        )}
        {...omit(props, "icon", "className")}
      />
    </div>
  );
});

Input.displayName = "Input";

export default Input;
