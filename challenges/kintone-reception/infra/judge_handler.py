"""No live role adapter is authorized for this draft."""


def judge(event, context):
    raise RuntimeError("read-only role observations unavailable")
