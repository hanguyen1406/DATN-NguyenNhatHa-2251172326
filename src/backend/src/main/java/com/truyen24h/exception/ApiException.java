package com.truyen24h.exception;

import lombok.Getter;
import org.springframework.http.HttpStatus;

import java.util.Map;

@Getter
public class ApiException extends RuntimeException {

    private final HttpStatus status;
    private final Object body;

    public ApiException(HttpStatus status, String message) {
        super(message);
        this.status = status;
        this.body = message == null ? null : Map.of("message", message);
    }

    public ApiException(HttpStatus status, String message, Object body) {
        super(message);
        this.status = status;
        this.body = body;
    }

    public static ApiException badRequest(String message) {
        return new ApiException(HttpStatus.BAD_REQUEST, message);
    }

    public static ApiException badRequest(String message, Object body) {
        return new ApiException(HttpStatus.BAD_REQUEST, message, body);
    }

    public static ApiException unauthorized(String message) {
        return new ApiException(HttpStatus.UNAUTHORIZED, message);
    }

    public static ApiException unauthorized(String message, Object body) {
        return new ApiException(HttpStatus.UNAUTHORIZED, message, body);
    }

    public static ApiException forbidden(String message) {
        return new ApiException(HttpStatus.FORBIDDEN, message);
    }

    public static ApiException forbidden(String message, Object body) {
        return new ApiException(HttpStatus.FORBIDDEN, message, body);
    }

    public static ApiException forbiddenEmpty() {
        return new ApiException(HttpStatus.FORBIDDEN, null, null);
    }

    public static ApiException notFound() {
        return new ApiException(HttpStatus.NOT_FOUND, null, null);
    }

    public static ApiException notFound(String message) {
        return new ApiException(HttpStatus.NOT_FOUND, message);
    }

    public static ApiException conflict(String message) {
        return new ApiException(HttpStatus.CONFLICT, message);
    }

    public static ApiException conflict(String message, Object body) {
        return new ApiException(HttpStatus.CONFLICT, message, body);
    }

    public static ApiException tooManyRequests(String message) {
        return new ApiException(HttpStatus.TOO_MANY_REQUESTS, message);
    }

    public static ApiException internalError(String message) {
        return new ApiException(HttpStatus.INTERNAL_SERVER_ERROR, message);
    }
}
