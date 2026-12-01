#!/usr/bin/env python3
"""Build site/data.json from venues.yml + upstream YAML + local overrides."""
import pathlib

import yaml

ROOT = pathlib.Path(__file__).resolve().parent.parent


def load_yaml(path):
    return yaml.safe_load(pathlib.Path(path).read_text())