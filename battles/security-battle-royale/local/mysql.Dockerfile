FROM mysql:8.0@sha256:7dcddc01f13bab2f15cde676d44d01f61fc9f99fe7785e86196dfc07d358ae2b
# Oracle Linux 9: require the incident fix, not just a successful package command.
# Its rpm finds nothing for a range such as "ca-certificates >= 1", so compare the versions.
RUN microdnf upgrade -y --disablerepo='*' --enablerepo=ol9_baseos_latest ca-certificates \
    && installed="$(rpm -q --qf '%{VERSION}-%{RELEASE}' ca-certificates)" \
    && test "$(rpm --eval "%{lua: print(rpm.vercmp('$installed', '2025.2.80_v9.0.305-91.0.1.el9'))}")" -ge 0 \
    && microdnf clean all
