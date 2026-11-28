package com.harirrou.fedyet.data

import com.harirrou.fedyet.engine.LogEntry
import com.harirrou.fedyet.engine.Need
import java.time.Instant
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withTimeoutOrNull

/**
 * The app's one doorway to its data when sync is available. A home lives on the phone
 * ([local]) until someone in it invites another person; only then is it moved to the cloud
 * ([remote]), so one-phone homes never leave the phone. A home joined with a code is in the
 * cloud from the start.
 */
class CompositeHomeRepository(
    private val local: LocalHomeRepository,
    private val remote: FirestoreHomeRepository,
    scope: CoroutineScope,
) : HomeRepository {

    override val ready: StateFlow<Boolean> = combine(local.ready, remote.ready) { a, b -> a && b }
        .stateIn(scope, SharingStarted.Eagerly, false)

    override val home: StateFlow<HomeSnapshot?> = combine(local.home, remote.home) { l, r -> r ?: l }
        .stateIn(scope, SharingStarted.Eagerly, null)

    override val canSync: Boolean = true

    private fun active(): HomeRepository = if (remote.home.value != null) remote else local

    private val uploading = Mutex()

    /** Moves the phone's home to the cloud. True when the cloud copy is in place and showing. */
    private suspend fun uploadLocalHome(): Boolean = uploading.withLock {
        if (remote.home.value != null) return@withLock true
        val phoneHome = local.home.value ?: return@withLock false
        if (phoneHome.isSample) return@withLock false
        if (runCatching { remote.importHome(phoneHome) }.getOrDefault(false) != true) return@withLock false
        // Keep the phone copy until the cloud copy is showing, so nothing flickers or is lost.
        val shown = withTimeoutOrNull(UPLOAD_WAIT_MS) { remote.home.first { it != null } } != null
        if (shown) local.deleteEverything()
        shown
    }

    override suspend fun createHome(homeName: String, myName: String) {
        if (local.home.value?.isSample == true) local.deleteEverything()
        local.createHome(homeName, myName)
    }

    override suspend fun createSampleHome() = local.createSampleHome()
    override suspend fun renameHome(name: String) = active().renameHome(name)
    override suspend fun renameMe(name: String) = active().renameMe(name)
    override suspend fun addLog(needId: String, at: Instant): LogEntry? = active().addLog(needId, at)
    override suspend fun undo(logId: String) = active().undo(logId)
    override suspend fun savePet(pet: Pet, newNeeds: List<Need>) = active().savePet(pet, newNeeds)
    override suspend fun deletePet(petId: String) = active().deletePet(petId)
    override suspend fun saveNeed(need: Need) = active().saveNeed(need)
    override suspend fun deleteNeed(needId: String) = active().deleteNeed(needId)
    override suspend fun saveSupply(supply: Supply) = active().saveSupply(supply)
    override suspend fun deleteSupply(supplyId: String) = active().deleteSupply(supplyId)
    override suspend fun deleteEverything() = active().deleteEverything()
    override suspend fun createInvite(): String? = if (uploadLocalHome()) remote.createInvite() else null
    override suspend fun allLogs(): List<LogEntry> = active().allLogs()
    override suspend fun awaitFresh(timeoutMs: Long) = remote.awaitFresh(timeoutMs)

    override suspend fun joinHome(code: String, myName: String): JoinResult {
        val result = remote.joinHome(code, myName)
        if (result == JoinResult.JOINED && local.home.value?.isSample == true) local.deleteEverything()
        return result
    }

    private companion object {
        const val UPLOAD_WAIT_MS = 20_000L
    }
}
