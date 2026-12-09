package com.truyen24h.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@NoArgsConstructor
@AllArgsConstructor
public class CategoryRequest {

    @NotBlank(message = "Tên danh mục không được rỗng")
    @Size(max = 100, message = "Tên danh mục không được vượt quá 100 ký tự")
    private String name;

    @Size(max = 120, message = "Slug danh mục không được vượt quá 120 ký tự")
    @Pattern(regexp = "^$|^[A-Za-z0-9]+(?:-[A-Za-z0-9]+)*$", message = "Slug danh mục không hợp lệ")
    private String slug;

    @Size(max = 2000, message = "Mô tả danh mục không được vượt quá 2000 ký tự")
    private String description;
}
