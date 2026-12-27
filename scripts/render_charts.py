"""Draws docs/wait-by-hour.png and docs/cover.png from docs/experiments.txt.
usage: npm run -s experiments > docs/experiments.txt && python3 scripts/render_charts.py"""
import re
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt

rows = {}
for line in open("docs/experiments.txt"):
    m = re.match(r"\s+(\d+) agents: h1 ", line)
    if m:
        rows[int(m[1])] = [int(x) / 60 for x in re.findall(r"h\d (\d+)s", line)]
COLORS = {10: "#d62839", 11: "#e08e0b", 12: "#2a7fb8", 14: "#2b9348"}

def draw(path, size, title, pad):
    fig, ax = plt.subplots(figsize=size, dpi=150)
    hours = range(1, 9)
    for n, ys in rows.items():
        ax.plot(hours, ys, color=COLORS[n], lw=3.2, marker="o", ms=6)
        dy = {11: 0.15, 12: 0.12, 14: -0.1}.get(n, 0)
        ax.text(8.15, ys[-1] + dy, f"{n} agents", color=COLORS[n], va="center", fontsize=13, weight="bold")
    ax.set_xlim(0.8, 9.5)
    ax.set_ylim(-0.3, 12.8)
    ax.set_xticks(list(hours))
    ax.set_xlabel("Hour of the shift", fontsize=12)
    ax.set_ylabel("Average wait (minutes)", fontsize=12)
    ax.grid(axis="y", alpha=0.25)
    ax.spines[["top", "right"]].set_visible(False)
    ax.set_title(title, loc="left", fontsize=17, weight="bold", pad=pad)
    fig.text(0.99, 0.012, "Simulated: 100 calls per 30 min, 180 s handle time, mean of 2,000 days, nobody hangs up", ha="right", fontsize=9, color="#555")
    fig.tight_layout(rect=(0, 0.03, 1, 1))
    fig.savefig(path)

draw("docs/wait-by-hour.png", (10, 5.6), "Ten agents' worth of calls: average wait by hour", 12)
draw("docs/cover.png", (10, 4.2), "10 agents, 10 agents' worth of calls", 12)
