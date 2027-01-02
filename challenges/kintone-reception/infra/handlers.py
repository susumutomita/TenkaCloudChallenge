"""Internal Lambda adapters. Trusted collaborators are installed outside the event."""
from dataclasses import dataclass, field
from typing import Callable
import json
import re

from host.roles import Identity, RoleJudge, same_identity
from infra.runtime import Dispatcher, Refused, Request, Scope


@dataclass(frozen=True)
class Invocation:
    scope: Scope
    request_id: str
    operation: str
    sequence: int


@dataclass(frozen=True)
class Lifecycle:
    dispatcher: Dispatcher
    resolve: Callable  # authenticated delivery -> previously assigned invocation

    def __call__(self, event, context):
        try:
            bound = self.resolve(context)
            scope = self.dispatcher.store.scope
            if (type(bound) is not Invocation or bound.scope != scope
                    or type(bound.request_id) is not str or not re.fullmatch("[a-z0-9-]{1,64}", bound.request_id)
                    or type(event) is not dict or event != {
                        "operation": bound.operation, "requestId": bound.request_id,
                        "physicalId": scope.physical_id()}):
                raise Refused("unbound request")
            request = Request(scope, bound.operation, bound.sequence)
            dispatcher = Dispatcher(self.dispatcher.store, self.dispatcher.actions,
                                    self.dispatcher.clock, context.get_remaining_time_in_millis)
            result = dispatcher.handle(request)
            return {"status": result.status, "physicalId": result.physical_id,
                    "requestId": bound.request_id}
        except Exception:
            pass
        raise Refused("unverified lifecycle delivery")


@dataclass(frozen=True)
class Grant:
    identity: Identity
    stack: str
    operation: str
    expires: int


@dataclass(frozen=True)
class Judge:
    """Only a verified invocation context supplies authority. Body carries no identity."""
    service: RoleJudge = field(repr=False)
    stack: str
    authenticate: Callable = field(repr=False)
    current: Callable = field(repr=False)
    clock: Callable = field(repr=False)

    def _authorized(self, context):
        grant = self.authenticate(context)
        now = self.clock()
        return (type(grant) is Grant and type(now) is int and type(grant.expires) is int
                and now < grant.expires and grant.operation == "judge"
                and self.stack and self.stack == grant.stack
                and same_identity(grant.identity, self.service.identity)
                and same_identity(self.current(), grant.identity)
                and context.get_remaining_time_in_millis() > 0)

    def __call__(self, event, context):
        def reply(status, data=None):
            return {"statusCode": status, "headers": {"Cache-Control": "no-store",
                    "Content-Type": "application/json"}, "body": json.dumps(data)}

        try:
            if type(event) is not dict or event != {"operation": "judge"} or not self._authorized(context):
                return reply(403)
            result = self.service.response(self.service.identity)
            if result is not None and self._authorized(context):
                return reply(200, result)
        except Exception:
            pass
        return reply(503)
