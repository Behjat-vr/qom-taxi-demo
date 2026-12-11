import json
import os
from pathlib import Path
from urllib.request import Request, urlopen

SOURCE = "https://qom-train-taxi-fares-api.finitering8.chatgpt.site/tariff"
PUBLISHED = "https://behjat-vr.github.io/qom-taxi-demo/tariff.json"
FILE = Path("tariff.json")
MAX_FARE = 100_000_000


def read_tariff(url):
    request = Request(url, headers={"Accept": "application/json", "Cache-Control": "no-cache"})
    with urlopen(request, timeout=20) as response:
        return json.load(response)


def approved_tariff(data):
    base, rate, revision = (data[key] for key in ("baseFare", "rate", "revision"))
    if not (
        type(base) is int and 0 <= base <= MAX_FARE
        and type(rate) is int and 0 < rate <= MAX_FARE
        and type(revision) is int and revision >= 1
        and data["setup"] is False
    ):
        raise ValueError("Invalid or unconfigured approved tariff")
    return {"baseFare": base, "rate": rate, "revision": revision}


def sync():
    live = approved_tariff(read_tariff(SOURCE))
    current = json.loads(FILE.read_text(encoding="utf-8"))
    if current.get("revision", 0) > live["revision"]:
        raise ValueError("Refusing to overwrite a newer tariff")
    FILE.write_text(json.dumps(live, indent=2) + "\n", encoding="utf-8")
    try:
        published = read_tariff(PUBLISHED)
    except (OSError, ValueError):
        published = None
    with open(os.environ["GITHUB_OUTPUT"], "a", encoding="utf-8") as output:
        publish = os.environ.get("GITHUB_EVENT_NAME") == "push" or published != live
        print("deploy=" + str(publish).lower(), file=output)


if __name__ == "__main__":
    sync()
