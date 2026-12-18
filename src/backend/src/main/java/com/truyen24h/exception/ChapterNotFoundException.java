package com.truyen24h.exception;

public final class ChapterNotFoundException extends RuntimeException {

    public ChapterNotFoundException(Long id) {
        super("Không tìm thấy chương " + id);
    }
}
