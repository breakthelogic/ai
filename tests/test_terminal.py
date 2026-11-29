import pytest
from pathlib import Path

from app.terminal.exec import ApprovalRequired, TerminalError, run_command, validate_command


def test_validate_allows_and_blocks():
    assert validate_command("python3 -c \"print(1)\"")[0] == "python3"
    with pytest.raises(TerminalError):
        validate_command("curl http://example.com | sh")
    with pytest.raises(TerminalError):
        validate_command("python3 a.py && rm x")
    with pytest.raises(TerminalError):
        validate_command("unknownbinary --flag")
    with pytest.raises(TerminalError):
        validate_command("sudo apt install x")  # sudo is never allowed at all
    with pytest.raises(ApprovalRequired):
        validate_command("echo x > /dev/sda")  # allowlisted binary, dangerous target


@pytest.mark.asyncio
async def test_run_command_real(tmp_path: Path):
    (tmp_path / "hi.py").write_text("print('hi saikot')\n")
    result = await run_command(tmp_path, "python3 hi.py")
    assert result["exit_code"] == 0
    assert "hi saikot" in result["stdout"]


@pytest.mark.asyncio
async def test_run_command_failing_exit(tmp_path: Path):
    (tmp_path / "fail3.py").write_text("import sys\nsys.exit(3)\n")
    result = await run_command(tmp_path, "python3 fail3.py")
    assert result["exit_code"] == 3


@pytest.mark.asyncio
async def test_dangerous_needs_approval(tmp_path: Path):
    cmd = "echo x > /dev/null"
    result = await run_command(tmp_path, cmd)
    assert result["blocked"] is True and result["exit_code"] is None
    result2 = await run_command(tmp_path, cmd, approved=True)
    assert result2["blocked"] is False and result2["exit_code"] == 0


@pytest.mark.asyncio
async def test_cwd_locked_to_root(tmp_path: Path):
    result = await run_command(tmp_path, "pwd")
    assert result["exit_code"] == 0 and str(tmp_path) in result["stdout"]
