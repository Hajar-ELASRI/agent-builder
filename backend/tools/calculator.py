"""Arithmetic tool with a deliberately small, safe expression language."""

import ast
import operator

from langchain.tools import tool

_BINARY_OPERATORS = {
    ast.Add: operator.add,
    ast.Sub: operator.sub,
    ast.Mult: operator.mul,
    ast.Div: operator.truediv,
    ast.Mod: operator.mod,
    ast.Pow: operator.pow,
}
_UNARY_OPERATORS = {ast.UAdd: operator.pos, ast.USub: operator.neg}


def _evaluate(node: ast.AST) -> float:
    if isinstance(node, ast.Expression):
        return _evaluate(node.body)
    if isinstance(node, ast.Constant) and type(node.value) in (int, float):
        return float(node.value)
    if isinstance(node, ast.BinOp) and type(node.op) in _BINARY_OPERATORS:
        left = _evaluate(node.left)
        right = _evaluate(node.right)
        if isinstance(node.op, ast.Pow) and abs(right) > 12:
            raise ValueError("Exponents must be between -12 and 12")
        return float(_BINARY_OPERATORS[type(node.op)](left, right))
    if isinstance(node, ast.UnaryOp) and type(node.op) in _UNARY_OPERATORS:
        return float(_UNARY_OPERATORS[type(node.op)](_evaluate(node.operand)))
    raise ValueError("Only numbers, parentheses, and arithmetic operators are allowed")


@tool
def calculator(expression: str) -> float:
    """Calculate a numeric expression using +, -, *, /, %, **, and parentheses."""
    if len(expression) > 200:
        raise ValueError("Expression is too long")
    try:
        tree = ast.parse(expression, mode="eval")
        return _evaluate(tree)
    except (SyntaxError, TypeError, ZeroDivisionError) as exc:
        raise ValueError("Invalid arithmetic expression") from exc

