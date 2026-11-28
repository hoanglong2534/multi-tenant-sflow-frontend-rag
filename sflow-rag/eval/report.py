"""Gom số đo của một lần đánh giá rồi ghi ra `eval/results/<bộ nhúng>.json` (máy đọc) và `.md` (bảng để chép vào
chương thực nghiệm). Mỗi mục là một bảng: danh sách dòng, hoặc một dòng dạng khoá → giá trị."""

import json
import platform
import subprocess
from dataclasses import dataclass, field
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

Row = dict[str, Any]
"""Một dòng của bảng kết quả."""


@dataclass
class Report:
    """Kết quả của một lần chạy đánh giá với một bộ nhúng."""

    embedder: str
    configuration: Row
    """Nhà cung cấp, mô hình, tham số truy xuất — tiêu chí hợp lệ: ghi rõ cấu hình."""
    sections: dict[str, list[Row]] = field(default_factory=dict)

    def add(self, title: str, rows: list[Row] | Row) -> None:
        """Thêm (hoặc thay) một bảng."""
        self.sections[title] = rows if isinstance(rows, list) else [rows]

    def write(self, directory: Path) -> tuple[Path, Path]:
        """Ghi hai tệp kết quả; trả đường dẫn JSON và markdown."""
        directory.mkdir(parents=True, exist_ok=True)
        header: Row = {
            "embedder": self.embedder,
            "ranAt": datetime.now(UTC).isoformat(timespec="seconds"),
            "commit": _git_commit(),
            "machine": f"{platform.system()} {platform.release()} · {platform.processor() or platform.machine()}",
            "python": platform.python_version(),
            **self.configuration,
        }
        json_path = directory / f"{self.embedder}.json"
        markdown_path = directory / f"{self.embedder}.md"
        payload = {"run": header, "sections": self.sections}
        json_path.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        markdown_path.write_text(_markdown(header, self.sections), encoding="utf-8")
        return json_path, markdown_path


def _markdown(header: Row, sections: dict[str, list[Row]]) -> str:
    lines = [f"# Kết quả đánh giá — {header['embedder']}", "", *_table([header]), ""]
    for title, rows in sections.items():
        lines += [f"## {title}", "", *_table(rows), ""]
    return "\n".join(lines)


def _table(rows: list[Row]) -> list[str]:
    if not rows:
        return ["*(không có dòng)*"]
    columns = list(rows[0])
    lines = ["| " + " | ".join(columns) + " |", "|" + "---|" * len(columns)]
    lines += ["| " + " | ".join(_cell(row.get(column)) for column in columns) + " |" for row in rows]
    return lines


def _cell(value: object) -> str:
    if isinstance(value, float):
        return f"{value:.3f}"
    if value is None:
        return "—"
    return str(value).replace("|", "\\|")


def _git_commit() -> str:
    """Mã commit đang chạy — để biết số đo ứng với mã nào."""
    try:
        completed = subprocess.run(
            ["git", "rev-parse", "--short", "HEAD"],  # noqa: S607 — git lấy từ PATH của máy phát triển
            capture_output=True,
            text=True,
            check=True,
        )
    except (OSError, subprocess.CalledProcessError):
        return "không rõ"
    return completed.stdout.strip()
